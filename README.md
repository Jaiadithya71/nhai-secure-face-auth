# NHAI Secure Offline Face Authentication

A high-performance, offline-first facial recognition and biometric verification mobile application built with **React Native** and **TypeScript**. Developed for the **NHAI (National Highways Authority of India) Hackathon 7.0**, this project implements secure identity verification at toll plazas and remote highway corridors where network connectivity is limited or unavailable.

---

## 🌟 Key Features

*   **Offline-First Biometrics:** Performs 100% of the face detection, liveness analysis, and identity matching locally on the device—no server round-trips or internet required.
*   **Edge-AI Liveness Detection:** Employs real-time on-device machine learning models to detect presentation attacks (spoofing via photos, videos, or 3D masks) directly in the camera feed.
*   **Encrypted Storage at Rest:** Integrates SQLCipher/SQLite storage with customized cryptographic polyfills to keep biometric templates and credentials encrypted and safe from extraction.
*   **High-Speed Frame Processing:** Utilizes custom worklets and frame processors via `react-native-vision-camera` to achieve real-time boundary tracking and face detection at 30+ FPS.

---

## 🛠️ Tech Stack & Dependencies

*   **Core:** React Native, TypeScript
*   **Camera & Vision:** `react-native-vision-camera` (v4), `react-native-vision-camera-face-detector`
*   **Local AI Execution:** `react-native-fast-tflite`
*   **Storage & Encryption:** `react-native-sqlite-storage` (SQLCipher configuration)
*   **Bridges & Worklets:** `react-native-worklets-core`
*   **Security & Polyfills:** Native Keychain (`react-native-keychain`) and Hermes-compatible cryptographic encoders.

---

## 🚀 Getting Started

### Prerequisites

*   Node.js (>= 22.11.0)
*   Android SDK & Emulator / Physical Test Device
*   JDK 17
*   CocoaPods (for iOS builds)

### Installation

1.  **Clone the Repository:**
    ```bash
    git clone https://github.com/Jaiadithya71/nhai-secure-face-auth.git
    cd nhai-secure-face-auth
    ```

2.  **Install Dependencies:**
    ```bash
    npm install
    ```

3.  **Configure Environment Variables (Optional):**
    Create a local `.env` file for configuring database encryption seeds or developer mode options (never commit this file).

---

## 📱 Running the App

### 1. Start the Metro Bundler
Run the development server with a clean cache:
```bash
npm start -- --reset-cache
```

### 2. Build for Android
Run the application on a connected device or running emulator:
```bash
npm run android
```

### 3. Build for iOS
Install Pods and run the application on an iOS Simulator:
```bash
cd ios && pod install && cd ..
npm run ios
```

---

## 🔒 Security Compliance

This application is built with security as a primary design requirement:
*   **No Cloud Sync:** Biometric signatures never leave the device.
*   **Protected Storage:** Key encryption keys (KEKs) are securely stored in the Android Keystore / iOS Keychain.
*   **Hermes Compatibility:** Lightweight, pure-JS UTF-8 encoder/decoder helpers handle database decryption safely in the Hermes engine without relying on global Node.js polyfills.
