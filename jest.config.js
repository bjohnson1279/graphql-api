const path = require('path');
const fs = require('fs');

const expressNodeModules = path.resolve(__dirname, '../express-api/node_modules');
const localTsJest = path.resolve(__dirname, 'node_modules/ts-jest');
const hasLocalTsJest = fs.existsSync(localTsJest);

module.exports = {
  preset: hasLocalTsJest ? 'ts-jest' : undefined,
  testEnvironment: 'node',
  roots: ['<rootDir>/src', '<rootDir>/tests'],
  collectCoverageFrom: ['src/**/*.ts', '!src/**/*.d.ts'],
  moduleFileExtensions: ['ts', 'js'],
  coverageReporters: ['text', 'text-summary', 'lcovonly'],
  coverageThreshold: {
    global: {
      lines: 95,
      statements: 95,
      functions: 95,
      branches: 75,
    },
  },
  testTimeout: 30000,
  ...(hasLocalTsJest
    ? {}
    : {
        moduleDirectories: ['node_modules', expressNodeModules],
        transform: {
          '^.+\\.tsx?$': [
            path.resolve(expressNodeModules, 'ts-jest'),
            {
              diagnostics: false,
            },
          ],
        },
      }),
};
