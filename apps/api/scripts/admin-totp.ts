// Выпуск второго шага входа админа платформы — только на сервере (в
// интерфейсе этого нет, D-071). Назначает роль платформы и новый секрет TOTP;
// старый секрет перестаёт работать, отметки второго шага у его сессий снимаются.
//
//   pnpm --filter @rasrochka/api admin:totp +79280000000 superadmin
//   pnpm --filter @rasrochka/api admin:totp +79280000000 --revoke
//
// Окружение: DATABASE_URL (роль API), DATA_ENCRYPTION_KEY. Печатает строку
// otpauth:// и секрет для ручного ввода — их видит только тот, кто запустил.
// На рабочем сервере команду запускает человек, а не агент: вывод агента
// сохраняется в его журнале. Новый выпуск снимает суточную блокировку кода.
import pg from "pg";
import { totpContext } from "../src/auth/admin-step";
import { normalizePhone } from "../src/auth/phone";
import { base32Encode, newTotpSecret, otpauthUri } from "../src/auth/totp";
import { parseDataKey, SecretBox } from "../src/crypto/secret-box";

const ROLES = ["superadmin", "moderator", "support", "finance"] as const;

export async function enrollAdmin(
  pool: pg.Pool,
  box: SecretBox,
  phone: string,
  role: (typeof ROLES)[number],
): Promise<{ userId: string; secret: Buffer }> {
  const secret = newTotpSecret();
  const client = await pool.connect();
  try {
    await client.query("begin");
    // Человек мог ещё ни разу не входить — заводим запись, как при первом входе.
    const { rows } = await client.query<{ id: string }>(
      `insert into users (phone) values ($1)
         on conflict (phone) do update set phone = excluded.phone
       returning id`,
      [phone],
    );
    const userId = rows[0]?.id;
    if (userId === undefined) throw new Error("пользователь не записан");
    const sealed = box.seal(secret, totpContext(userId));
    await client.query(
      `update users set platform_role = $2, totp_secret_enc = $3, totp_last_step = null,
                        totp_issued_at = now() where id = $1`,
      [userId, role, sealed],
    );
    await client.query(`update sessions set totp_verified_at = null where user_id = $1`, [userId]);
    await client.query("commit");
    return { userId, secret };
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
}

async function main() {
  const [rawPhone, arg] = process.argv.slice(2);
  const phone = rawPhone ? normalizePhone(rawPhone) : null;
  const url = process.env.DATABASE_URL;
  if (phone === null || url === undefined || arg === undefined) {
    console.error(
      "использование: admin-totp <телефон> <superadmin|moderator|support|finance|--revoke>",
    );
    console.error("окружение: DATABASE_URL, DATA_ENCRYPTION_KEY");
    process.exit(2);
  }
  const pool = new pg.Pool({ connectionString: url, max: 1 });
  try {
    if (arg === "--revoke") {
      const res = await pool.query(
        `update users set platform_role = null, totp_secret_enc = null, totp_last_step = null
          where phone = $1 returning id`,
        [phone],
      );
      await pool.query(
        `update sessions set totp_verified_at = null where user_id = any($1::uuid[])`,
        [res.rows.map((r: { id: string }) => r.id)],
      );
      console.log(res.rowCount ? `роль платформы у ${phone} снята` : `номера ${phone} нет`);
      return;
    }
    const role = ROLES.find((r) => r === arg);
    if (role === undefined) throw new Error(`роль: ${ROLES.join(", ")}`);
    const box = new SecretBox(parseDataKey(process.env.DATA_ENCRYPTION_KEY ?? ""));
    const { secret } = await enrollAdmin(pool, box, phone, role);
    console.log(`роль ${role} и новый код для ${phone}. Добавьте в приложение-аутентификатор:`);
    console.log(otpauthUri(secret, phone));
    console.log(`или вручную, ключ: ${base32Encode(secret)}`);
  } finally {
    await pool.end();
  }
}

if (process.argv[1]?.endsWith("admin-totp.ts")) {
  main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
}
