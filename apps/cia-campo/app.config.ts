import type { ExpoConfig, ConfigContext } from 'expo/config';

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: process.env.CIA_TEST_APK === '1' ? 'CIA Campo Teste' : 'CIA Campo',
  slug: 'cia',
  owner: 'waggnerogs-team',
  scheme: 'ciacampo',
  version: '1.0.0',
  icon: './assets/icon.png',
  orientation: 'portrait',
  userInterfaceStyle: 'light',
  assetBundlePatterns: ['**/*'],
  android: {
    package: process.env.CIA_TEST_APK === '1' ? 'com.usecia.campo.preview' : 'com.usecia.campo',
    versionCode: 1,
    allowBackup: false,
    adaptiveIcon: {
      foregroundImage: './assets/adaptive-icon.png',
      monochromeImage: './assets/monochrome-icon.png',
      backgroundColor: '#FFFFFF'
    },
    permissions: [
      'android.permission.CAMERA',
      'android.permission.ACCESS_COARSE_LOCATION',
      'android.permission.ACCESS_FINE_LOCATION'
    ],
    blockedPermissions: [
      'android.permission.RECORD_AUDIO',
      'android.permission.ACCESS_BACKGROUND_LOCATION',
      'android.permission.FOREGROUND_SERVICE_LOCATION',
      'android.permission.READ_EXTERNAL_STORAGE',
      'android.permission.WRITE_EXTERNAL_STORAGE',
      'android.permission.READ_MEDIA_IMAGES',
      'android.permission.READ_MEDIA_VIDEO',
      'android.permission.READ_MEDIA_VISUAL_USER_SELECTED',
      'android.permission.USE_BIOMETRIC',
      'android.permission.USE_FINGERPRINT',
      'android.permission.SYSTEM_ALERT_WINDOW',
      'android.permission.DUMP',
      'android.permission.VIBRATE'
    ]
  },
  plugins: [
    [
      'expo-image-picker',
      {
        cameraPermission:
          'O CIA Campo usa a câmera somente quando você registra uma evidência solicitada na visita.',
        microphonePermission: false
      }
    ],
    [
      'expo-location',
      {
        locationWhenInUsePermission:
          'O CIA Campo registra sua localização apenas no momento do check-in e do check-out.',
        isAndroidBackgroundLocationEnabled: false,
        isAndroidForegroundServiceEnabled: false
      }
    ]
  ],
  extra: {
    eas: { projectId: '8e01f0f1-7203-4c56-b43b-855d879eddbd' },
    privacyPolicyUrl: 'https://app.usecia.com/privacidade.html',
    supportUrl: 'https://app.usecia.com/suporte.html'
  }
});
