Pod::Spec.new do |s|
  s.name           = 'VideoShrink'
  s.version        = '1.0.0'
  s.summary        = 'Re-encodes a video shot in the app before it is uploaded.'
  s.description    = 'Re-encodes a video shot in the app to 1080p HEVC before it is uploaded.'
  s.license        = 'UNLICENSED'
  s.author         = 'Percho'
  s.homepage       = 'https://www.percho.co'
  s.platforms      = {
    :ios => '16.4'
  }
  s.swift_version  = '5.9'
  s.source         = { git: 'https://github.com/PerchoOrg/Percho.git' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'

  s.source_files = "**/*.{h,m,swift}"
  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
    'SWIFT_COMPILATION_MODE' => 'wholemodule'
  }
end
