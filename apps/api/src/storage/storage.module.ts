import { Global, Module } from '@nestjs/common';
import { APP_CONFIG, type AppConfig } from '../config.js';
import { FILE_STORAGE, LocalFileStorage } from './file-storage.js';

@Global()
@Module({
  providers: [
    {
      provide: FILE_STORAGE,
      inject: [APP_CONFIG],
      useFactory: (config: AppConfig) => {
        if (config.NODE_ENV === 'production' && !config.ALLOW_LOCAL_STORAGE) {
          throw new Error(
            'Local file storage is for development only. Configure S3, or set ALLOW_LOCAL_STORAGE=true for a single-server pilot.',
          );
        }
        return new LocalFileStorage(config.STORAGE_DIR);
      },
    },
  ],
  exports: [FILE_STORAGE],
})
export class StorageModule {}
