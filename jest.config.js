const path = require('path');
const fs = require('fs');

const expressNodeModules = path.resolve(__dirname, '../express-api/node_modules');
const localTsJest = path.resolve(__dirname, 'node_modules/ts-jest');
const hasLocalTsJest = fs.existsSync(localTsJest);
// pdfkit >= 0.21 loads ESM-only dependencies (fontkit and friends) that
// Jest's CommonJS runtime cannot require on Node < 24.9. Tests use pdfkit's
// self-contained CJS bundle instead; production still loads pdfkit normally.
const pdfkitStandalone = [
  path.resolve(__dirname, 'node_modules/pdfkit/js/pdfkit.standalone.js'),
  path.resolve(expressNodeModules, 'pdfkit/js/pdfkit.standalone.js'),
].find((candidate) => fs.existsSync(candidate));

module.exports = {
  preset: hasLocalTsJest ? 'ts-jest' : undefined,
  testEnvironment: 'node',
  roots: ['<rootDir>/src', '<rootDir>/tests'],
  collectCoverageFrom: ['src/**/*.ts', '!src/**/*.d.ts'],
  moduleFileExtensions: ['ts', 'js'],
  moduleNameMapper: pdfkitStandalone ? { '^pdfkit$': pdfkitStandalone } : {},
  coverageReporters: ['text', 'text-summary', 'lcovonly'],
  coverageThreshold: {
    global: {
      lines: 98,
      statements: 97,
      functions: 97,
      branches: 83,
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
