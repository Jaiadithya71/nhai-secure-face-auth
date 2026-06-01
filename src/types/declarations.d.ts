declare module 'react-native-sqlite-storage' {
  export interface SQLiteDatabase {
    executeSql(sql: string, params?: any[]): Promise<[any]>;
    transaction(callback: (tx: any) => void): Promise<void>;
  }

  export function openDatabase(
    params: {
      name: string;
      location?: string;
      key?: string;
      [key: string]: any;
    },
    success?: () => void,
    error?: (err: any) => void
  ): Promise<SQLiteDatabase>;

  export function enablePromise(enable: boolean): void;
}
