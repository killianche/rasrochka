// Кривая движения 09 §6: ease-out `cubic-bezier(0.16, 1, 0.3, 1)`, без пружин.

import { motion } from "@rasrochka/tokens";
import { Easing } from "react-native-reanimated";

const [x1, y1, x2, y2] = motion.ease;

export const EASE = Easing.bezier(x1, y1, x2, y2);
