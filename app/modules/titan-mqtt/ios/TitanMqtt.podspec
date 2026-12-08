Pod::Spec.new do |s|
  s.name           = 'TitanMqtt'
  s.version        = '0.1.0'
  s.summary        = 'MQTT v5 over TLS client for the Titan OS TV control channel'
  s.description    = s.summary
  s.author         = ''
  s.homepage       = 'https://docs.expo.dev/modules/'
  s.platforms      = { :ios => '15.1' }
  s.source         = { git: '' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.pod_target_xcconfig = { 'DEFINES_MODULE' => 'YES' }
  s.source_files = "**/*.{h,m,swift}"
end
