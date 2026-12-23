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
  // @apollo/server >= 6 ships ESM only, which Jest's CommonJS runtime cannot
  // require on Node < 24.9. Compile that one package to CommonJS for tests;
  // production loads it through Node's native require(esm).
  transformIgnorePatterns: ['/node_modules/(?!@apollo/server/)'],
  ...(hasLocalTsJest
    ? {
        transform: {
          '/node_modules/@apollo/server/.+\\.js$': [
            'ts-jest',
            {
              diagnostics: false,
              tsconfig: { allowJs: true, module: 'commonjs', target: 'es2022', esModuleInterop: true },
            },
          ],
          // 151002 is ts-jest's nodenext advisory; the rest are its default ignores.
          '^.+\\.tsx?$': ['ts-jest', { diagnostics: { ignoreCodes: [6059, 18002, 18003, 151002] } }],
        },
      }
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
