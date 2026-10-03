const path = require('path');
const fs = require('fs');

const expressNodeModules = path.resolve(__dirname, '../express-api/node_modules');
const localTsJest = path.resolve(__dirname, 'node_modules/ts-jest');
const hasLocalTsJest = fs.existsSync(localTsJest);

module.exports = {
  preset: hasLocalTsJest ? 'ts-jest' : undefined,
  testEnvironment: 'node',
  roots: ['<rootDir>/tests'],
  moduleFileExtensions: ['ts', 'js'],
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
