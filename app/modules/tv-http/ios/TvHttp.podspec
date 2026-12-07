Pod::Spec.new do |s|
  s.name           = 'TvHttp'
  s.version        = '0.1.0'
  s.summary        = 'HTTPS client that trusts the Philips TV self-signed certificate'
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
