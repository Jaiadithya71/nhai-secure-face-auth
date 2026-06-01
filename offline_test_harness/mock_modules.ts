import Module from 'module';

// Define the mock modules
const mockReactNative = {
  Platform: { OS: 'android' },
  PermissionsAndroid: {
    PERMISSIONS: { CAMERA: 'android.permission.CAMERA' },
    RESULTS: { GRANTED: 'granted' },
    request: async () => 'granted'
  },
  Alert: {
    alert: (title: string, message: string) => {
      console.log(`\n📢 [ALERT - ${title}]: ${message}\n`);
    }
  }
};

const mockKeychain = {
  ACCESSIBLE: { WHEN_UNLOCKED: 'accessible_when_unlocked' },
  SECURITY_LEVEL: { SECURE_HARDWARE: 'secure_hardware' },
  getGenericPassword: async (options: any) => {
    // Return mock credentials
    return { username: 'nhai_admin', password: 'MOCK_KEYSTORE_AES_KEY_8910471280389102' };
  },
  setGenericPassword: async (username: string, password: string, options: any) => {
    return true;
  }
};

const mockTfliteModel = {
  inputs: [{ shape: [1, 112, 112, 3] }],
  runSync: (inputs: any) => {
    // Check if liveness check or recognition is running
    // The liveness input is 80x80 RGB = 19200 elements
    const isLiveness = inputs && inputs[0] && inputs[0].length === 80 * 80 * 3;
    
    if (isLiveness) {
      // Return softmax logits for anti-spoofing
      // global.simulatedLivenessState determines if it passes or fails
      const isReal = (global as any).simulatedLivenessState?.isReal ?? true;
      const output = new Float32Array(2);
      if (isReal) {
        output[0] = 3.0;  // High real score
        output[1] = -3.0; // Low spoof score
      } else {
        output[0] = -3.0; // Low real score
        output[1] = 3.0;  // High spoof score
      }
      return [output.buffer];
    } else {
      // Recognition model (512-dim embedding)
      // Return a simulated embedding based on global.simulatedLivenessState.userSeed
      const seed = (global as any).simulatedLivenessState?.userSeed ?? 1;
      const embedding = new Float32Array(512);
      for (let i = 0; i < 512; i++) {
        embedding[i] = Math.sin(seed + i) * 0.04;
      }
      return [embedding.buffer];
    }
  }
};

const mockFastTflite = {
  loadTensorflowModel: async (asset: any) => {
    return mockTfliteModel;
  }
};

// Database mock state
const enrolledPersonnel = new Map<string, any>();
const attendanceLogs = new Map<string, any>();

const mockDb = {
  executeSql: async (query: string, params: any[] = []) => {
    const q = query.trim().replace(/\s+/g, ' ').toUpperCase();
    
    if (q.startsWith('CREATE TABLE')) {
      return [{ rowsAffected: 0 }];
    }

    if (q.includes('SELECT COUNT(*)')) {
      const isPersonnel = q.includes('ENROLLED_PERSONNEL');
      const size = isPersonnel ? enrolledPersonnel.size : attendanceLogs.size;
      return [{
        rows: {
          length: 1,
          item: (idx: number) => ({ count: size })
        }
      }];
    }
    
    if (q.startsWith('INSERT OR REPLACE INTO ENROLLED_PERSONNEL')) {
      // params: [id, name_enc, role_enc, department_enc, face_embedding_enc, created_at]
      enrolledPersonnel.set(params[0], {
        id: params[0],
        name_enc: params[1],
        role_enc: params[2],
        department_enc: params[3],
        face_embedding_enc: params[4],
        created_at: params[5]
      });
      return [{ rowsAffected: 1 }];
    }
    
    if (q.startsWith('SELECT * FROM ENROLLED_PERSONNEL')) {
      const rowsList = Array.from(enrolledPersonnel.values());
      return [{
        rows: {
          length: rowsList.length,
          item: (idx: number) => rowsList[idx]
        }
      }];
    }
    
    if (q.startsWith('INSERT INTO OFFLINE_ATTENDANCE_LOG')) {
      // params: [id, personnel_id, auth_timestamp, liveness_status, confidence_score, signed_checksum]
      attendanceLogs.set(params[0], {
        id: params[0],
        personnel_id: params[1],
        auth_timestamp: params[2],
        liveness_status: params[3],
        confidence_score: params[4],
        signed_checksum: params[5],
        sync_state: 0
      });
      return [{ rowsAffected: 1 }];
    }
    
    if (q.startsWith('SELECT * FROM OFFLINE_ATTENDANCE_LOG')) {
      const rowsList = Array.from(attendanceLogs.values()).sort((a, b) => b.auth_timestamp - a.auth_timestamp);
      return [{
        rows: {
          length: rowsList.length,
          item: (idx: number) => rowsList[idx]
        }
      }];
    }
    
    if (q.startsWith('UPDATE OFFLINE_ATTENDANCE_LOG SET SYNC_STATE = 1')) {
      params.forEach(id => {
        const record = attendanceLogs.get(id);
        if (record) record.sync_state = 1;
      });
      return [{ rowsAffected: params.length }];
    }
    
    if (q.includes('SELECT ID FROM OFFLINE_ATTENDANCE_LOG WHERE SYNC_STATE = 1')) {
      const rowsList = Array.from(attendanceLogs.values())
        .filter(r => r.sync_state === 1)
        .map(r => ({ id: r.id }));
      return [{
        rows: {
          length: rowsList.length,
          item: (idx: number) => rowsList[idx]
        }
      }];
    }
    
    if (q.startsWith('UPDATE OFFLINE_ATTENDANCE_LOG SET PERSONNEL_ID = \'DELETED_PURGED\'')) {
      // Secure overwrite!
      params.forEach(id => {
        const record = attendanceLogs.get(id);
        if (record) {
          record.personnel_id = 'DELETED_PURGED';
          record.auth_timestamp = 0;
          record.liveness_status = 0;
          record.confidence_score = 0.0;
          record.signed_checksum = '0000000000000000000000000000000000000000000000000000000000000000';
        }
      });
      return [{ rowsAffected: params.length }];
    }
    
    if (q.startsWith('DELETE FROM OFFLINE_ATTENDANCE_LOG')) {
      params.forEach(id => {
        attendanceLogs.delete(id);
      });
      return [{ rowsAffected: params.length }];
    }
    
    if (q.startsWith('VACUUM')) {
      return [{ rowsAffected: 0 }];
    }
    
    console.warn(`[MOCK SQL] Unhandled SQL Command: ${q}`);
    return [{ rowsAffected: 0 }];
  }
};

const mockSqlite = {
  enablePromise: () => {},
  openDatabase: async () => {
    return mockDb;
  }
};

// Intercept module require loader
const originalRequire = Module.prototype.require;
(Module.prototype as any).require = function (id: string) {
  if (id.endsWith('.tflite')) {
    return 999; // Return a dummy asset ID
  }
  if (id === 'react-native-sqlite-storage') {
    return mockSqlite;
  }
  if (id === 'react-native-fast-tflite') {
    return mockFastTflite;
  }
  if (id === 'react-native-keychain') {
    return mockKeychain;
  }
  if (id === 'react-native') {
    return mockReactNative;
  }
  return originalRequire.apply(this, arguments as any);
};

console.log("✅ Offline test mock environment loaded successfully.");
