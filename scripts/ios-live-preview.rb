# frozen_string_literal: true
# Genera únicamente una copia local de simulador. El esquema de archivo queda intacto.
require 'xcodeproj'
require 'fileutils'

root = File.expand_path('..', __dir__)
preview = File.join(root, 'ios/DerivedData-agent/live-preview')
dir = File.join(preview, 'ios/App')
FileUtils.mkdir_p(dir)
FileUtils.ln_s(File.join(root, 'node_modules'), preview) unless File.symlink?(File.join(preview, 'node_modules'))
FileUtils.cp(File.join(root, 'ios/debug.xcconfig'), File.dirname(dir))
%w[App App.xcodeproj CapApp-SPM Health.entitlements].each do |item|
  FileUtils.cp_r(File.join(root, 'ios/App', item), dir)
end
FileUtils.cp_r(File.join(root, 'ios/LiveActivity'), dir)
FileUtils.cp_r(File.join(root, 'dist/.'), File.join(dir, 'App/public'))
Dir.chdir(dir) do
  project = Xcodeproj::Project.open('App.xcodeproj')
  app = project.targets.find { |target| target.name == 'App' }
  widget = project.new_target(:app_extension, 'SessionWidget', :ios, '17.0')
  files = project.main_group.new_group('LiveActivity', 'LiveActivity')
  shared = files.new_file('SessionActivity.swift')
  widget.add_file_references([shared, files.new_file('SessionWidget.swift')])
  app.add_file_references([shared, files.new_file('SessionPlugin.swift')])
  app.add_dependency(widget)
  embed = app.new_copy_files_build_phase('Embed App Extensions')
  embed.symbol_dst_subfolder_spec = :plug_ins
  embed.add_file_reference(widget.product_reference)
  [app, widget].each do |target|
    target.build_configurations.each do |config|
      config.build_settings.merge!('SUPPORTED_PLATFORMS' => 'iphonesimulator', 'IPHONEOS_DEPLOYMENT_TARGET' => '17.0')
      next if target == app
      parent = app.build_configurations.find { |c| c.name == config.name }.build_settings
      config.build_settings.merge!(
        'PRODUCT_NAME' => 'SessionWidget', 'SDKROOT' => 'iphoneos',
        'PRODUCT_BUNDLE_IDENTIFIER' => 'ai.agenticwellness.app.live',
        'INFOPLIST_FILE' => 'LiveActivity/Info.plist', 'GENERATE_INFOPLIST_FILE' => 'YES',
        'CURRENT_PROJECT_VERSION' => parent['CURRENT_PROJECT_VERSION'], 'MARKETING_VERSION' => parent['MARKETING_VERSION'],
        'SWIFT_VERSION' => '5.0', 'APPLICATION_EXTENSION_API_ONLY' => 'YES', 'SKIP_INSTALL' => 'YES'
      )
    end
  end
  project.save
  plist = Xcodeproj::Plist.read_from_path('App/Info.plist')
  Xcodeproj::Plist.write_to_path(plist.merge('NSSupportsLiveActivities' => true), 'App/Info.plist')
  bridge = 'App/MedicationLabelPlugin.swift'
  text = File.read(bridge)
  abort 'No se encontró el puente de Capacitor' unless text.sub!('override func capacitorDidLoad() {',
    "override func capacitorDidLoad() {\n        bridge?.registerPluginInstance(SessionPlugin())")
  File.write(bridge, text)
end
