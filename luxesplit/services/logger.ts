/**
 * LOGGING SERVICE
 * 
 * Centralized logging with log levels that can be disabled in production.
 * Prevents console.log spam in production while keeping debug info in development.
 */

export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

interface LoggerConfig {
  minLevel: LogLevel;
  enabled: boolean;
  prefix: string;
}

const LOG_LEVELS: Record<LogLevel, number> = {
  debug: 0,
  info: 1,
  warn: 2,
  error: 3
};

// Default config: show warnings and errors in production, all logs in development
const isProduction = typeof process !== 'undefined' && process.env?.NODE_ENV === 'production';

const defaultConfig: LoggerConfig = {
  minLevel: isProduction ? 'warn' : 'debug',
  enabled: true,
  prefix: '[LuxeSplit]'
};

let config: LoggerConfig = { ...defaultConfig };

/**
 * Configure the logger.
 */
export function configureLogger(newConfig: Partial<LoggerConfig>): void {
  config = { ...config, ...newConfig };
}

/**
 * Check if a log level should be logged.
 */
function shouldLog(level: LogLevel): boolean {
  if (!config.enabled) return false;
  return LOG_LEVELS[level] >= LOG_LEVELS[config.minLevel];
}

/**
 * Format log message with timestamp and prefix.
 */
function formatMessage(level: LogLevel, message: string): string {
  const timestamp = new Date().toISOString().split('T')[1].slice(0, 12);
  return `${config.prefix} [${timestamp}] [${level.toUpperCase()}] ${message}`;
}

/**
 * Logger object with methods for each log level.
 */
export const logger = {
  /**
   * Debug level - detailed information for debugging.
   * Hidden in production by default.
   */
  debug: (message: string, ...args: unknown[]): void => {
    if (shouldLog('debug')) {
      console.log(formatMessage('debug', message), ...args);
    }
  },

  /**
   * Info level - general information.
   * Hidden in production by default.
   */
  info: (message: string, ...args: unknown[]): void => {
    if (shouldLog('info')) {
      console.info(formatMessage('info', message), ...args);
    }
  },

  /**
   * Warn level - warnings that don't break functionality.
   * Shown in production.
   */
  warn: (message: string, ...args: unknown[]): void => {
    if (shouldLog('warn')) {
      console.warn(formatMessage('warn', message), ...args);
    }
  },

  /**
   * Error level - errors that affect functionality.
   * Always shown.
   */
  error: (message: string, ...args: unknown[]): void => {
    if (shouldLog('error')) {
      console.error(formatMessage('error', message), ...args);
    }
  },

  /**
   * Group related logs together.
   */
  group: (label: string): void => {
    if (config.enabled && shouldLog('debug')) {
      console.group(`${config.prefix} ${label}`);
    }
  },

  groupEnd: (): void => {
    if (config.enabled && shouldLog('debug')) {
      console.groupEnd();
    }
  },

  /**
   * Log with timing information.
   */
  time: (label: string): void => {
    if (config.enabled && shouldLog('debug')) {
      console.time(`${config.prefix} ${label}`);
    }
  },

  timeEnd: (label: string): void => {
    if (config.enabled && shouldLog('debug')) {
      console.timeEnd(`${config.prefix} ${label}`);
    }
  }
};

/**
 * Create a scoped logger with a specific prefix.
 */
export function createLogger(scope: string) {
  const scopePrefix = `[${scope}]`;
  
  return {
    debug: (message: string, ...args: unknown[]) => 
      logger.debug(`${scopePrefix} ${message}`, ...args),
    info: (message: string, ...args: unknown[]) => 
      logger.info(`${scopePrefix} ${message}`, ...args),
    warn: (message: string, ...args: unknown[]) => 
      logger.warn(`${scopePrefix} ${message}`, ...args),
    error: (message: string, ...args: unknown[]) => 
      logger.error(`${scopePrefix} ${message}`, ...args),
  };
}

export default logger;
