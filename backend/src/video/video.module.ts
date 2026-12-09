import { Module } from '@nestjs/common';
import { DevPlayerController } from './dev-player.controller.js';
import {
  LessonVideoController,
  LessonVideoUploadController,
  VideoDeliveryController,
  VideoPlaybackController,
} from './video.controller.js';
import { VideoConfig } from './video.config.js';
import { VideoUploadService } from './video-upload.service.js';
import { VideoProcessor } from './video-processor.service.js';
import { VideoStorage } from './video-storage.service.js';
import { VideoTranscoder } from './video-transcoder.service.js';
import { VideoService } from './video.service.js';

@Module({
  controllers: [LessonVideoController, LessonVideoUploadController, VideoPlaybackController, VideoDeliveryController, DevPlayerController],
  providers: [VideoConfig, VideoStorage, VideoTranscoder, VideoProcessor, VideoService, VideoUploadService],
  exports: [VideoStorage, VideoProcessor],
})
export class VideoModule {}
