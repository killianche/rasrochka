# Локальный модуль Expo приложения покупателя (D-138): снимок для виджета в
# App Group и Live Activity «Платёж сегодня». Подключается автолинковкой Expo
# из apps/client/modules.
Pod::Spec.new do |s|
  s.name           = 'RasrochkaWidget'
  s.version        = '1.0.0'
  s.summary        = 'Виджет «Ближайший платёж» и Live Activity приложения покупателя'
  s.description    = 'Запись снимка в App Group и управление ActivityKit'
  s.author         = ''
  s.homepage       = 'https://rasrochka.217-177-75-68.sslip.io/'
  s.license        = { :type => 'UNLICENSED' }
  s.platforms      = { :ios => '15.1' }
  s.source         = { git: '' }
  s.static_framework = true
  s.swift_version  = '5.9'

  s.dependency 'ExpoModulesCore'

  s.source_files = '**/*.swift'
end
