Pod::Spec.new do |s|
  s.name = 'Ruler'
  s.version = '1.0.0'
  s.summary = 'Writes where every row is, on every frame'
  s.homepage = 'https://example.com'
  s.license = 'MIT'
  s.author = 'scroll-test'
  s.source = { git: '' }
  s.platforms = { :ios => '16.4' }
  s.static_framework = true
  s.swift_version = '5.9'
  s.dependency 'ExpoModulesCore'
  s.source_files = '**/*.swift'
end
