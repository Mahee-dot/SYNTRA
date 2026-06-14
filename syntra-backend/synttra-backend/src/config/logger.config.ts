import * as winston from 'winston';

const { combine, timestamp, json, colorize, printf } = winston.format;

const developmentFormat = combine(
  colorize(),
  timestamp(),
  printf(({ level, message, timestamp, context, trace, ...meta }) => {
    return `${timestamp} [${context || 'App'}] ${level}: ${message}${
      Object.keys(meta).length ? '\n' + JSON.stringify(meta, null, 2) : ''
    }${trace ? '\n' + trace : ''}`;
  }),
);

const productionFormat = combine(timestamp(), json());

export const winstonConfig: winston.LoggerOptions = {
  level: process.env.LOG_LEVEL || 'info',
  format:
    process.env.NODE_ENV === 'production' ? productionFormat : developmentFormat,
  transports: [
    new winston.transports.Console(),
    ...(process.env.NODE_ENV === 'production'
      ? [
          new winston.transports.File({
            filename: 'logs/error.log',
            level: 'error',
            maxsize: 10 * 1024 * 1024, // 10MB
            maxFiles: 5,
          }),
          new winston.transports.File({
            filename: 'logs/combined.log',
            maxsize: 10 * 1024 * 1024,
            maxFiles: 10,
          }),
        ]
      : []),
  ],
  exceptionHandlers: [
    new winston.transports.Console(),
    new winston.transports.File({ filename: 'logs/exceptions.log' }),
  ],
  rejectionHandlers: [
    new winston.transports.File({ filename: 'logs/rejections.log' }),
  ],
};
