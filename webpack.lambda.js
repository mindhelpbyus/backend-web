/**
 * Shared Webpack config factory for ALL Lambda functions.
 *
 * Usage in each Lambda's webpack.config.js:
 *
 *   const { createLambdaConfig } = require('../../webpack.lambda');
 *   module.exports = createLambdaConfig(__dirname);
 *
 * Why a factory?
 *   • Single source of truth — change build rules once, all Lambdas pick it up.
 *   • Eliminates drift: every Lambda bundles the same way, externalises
 *     Prisma the same way, and copies the layer binary the same way.
 *   • The per-Lambda webpack.config.js is a one-liner — nothing to get wrong.
 *
 * The config:
 *   entry:      ./src/handler.ts  (TypeScript, transpiled by ts-loader)
 *   output:     dist/handler.js   (commonjs2 for Lambda require())
 *   externals:  @prisma/client, aws-sdk, @aws-sdk/* (provided by layer / runtime)
 *   plugin:     CopyWebpackPlugin copies Prisma engine binaries from layers/
 */

const path = require('path');
const fs = require('fs');

/**
 * @param {string} lambdaDir - absolute path to the Lambda directory (pass __dirname)
 * @param {object} [overrides] - optional overrides merged into the config
 * @param {string} [overrides.entry] - custom entry point (default: './src/handler.ts')
 * @param {number} [overrides.memorySize] - unused by webpack, reserved for future
 * @returns {import('webpack').Configuration}
 */
function createLambdaConfig(lambdaDir, overrides = {}) {
  const projectRoot = path.resolve(lambdaDir, '..', '..', '..');
  const prismaLayerDir = path.join(projectRoot, 'layers', 'prisma-engine', 'nodejs', 'node_modules');
  const hasPrismaLayer = fs.existsSync(path.join(prismaLayerDir, '.prisma'));
  const hasTsConfig = fs.existsSync(path.join(lambdaDir, 'tsconfig.json'));

  // Build the plugins array — only add CopyWebpackPlugin if the Prisma layer exists
  const plugins = [];

  if (hasPrismaLayer) {
    // Require CopyWebpackPlugin — it's a devDependency of the root package
    let CopyWebpackPlugin;
    try {
      CopyWebpackPlugin = require('copy-webpack-plugin');
    } catch {
      // If not available, skip Prisma copy (local dev without layer)
      console.warn('[webpack.lambda] copy-webpack-plugin not found — skipping Prisma layer copy');
    }

    if (CopyWebpackPlugin) {
      plugins.push(
        new CopyWebpackPlugin({
          patterns: [
            {
              from: path.join(prismaLayerDir, '.prisma', 'client'),
              to: 'node_modules/.prisma/client',
              noErrorOnMissing: true,
              filter: (resourcePath) => {
                // Only copy the RHEL binary (Lambda runtime target)
                if (resourcePath.endsWith('.node')) {
                  return resourcePath.includes('rhel-openssl');
                }
                return true;
              },
            },
            {
              from: path.join(prismaLayerDir, '@prisma', 'client'),
              to: 'node_modules/@prisma/client',
              noErrorOnMissing: true,
            },
          ],
        }),
      );
    }
  }

  // ts-loader options
  const tsLoaderOptions = { transpileOnly: true };
  if (hasTsConfig) {
    tsLoaderOptions.configFile = path.resolve(lambdaDir, 'tsconfig.json');
    tsLoaderOptions.onlyCompileBundledFiles = true;
  }

  return {
    entry: overrides.entry || './src/handler.ts',
    target: 'node',
    mode: 'production',
    module: {
      rules: [
        {
          test: /\.ts$/,
          use: { loader: 'ts-loader', options: tsLoaderOptions },
          exclude: /node_modules/,
        },
      ],
    },
    resolve: {
      extensions: ['.ts', '.js'],
      modules: [
        path.resolve(lambdaDir, 'node_modules'),
        'node_modules',
      ],
    },
    output: {
      filename: 'handler.js',
      path: path.resolve(lambdaDir, 'dist'),
      libraryTarget: 'commonjs2',
    },
    externals: {
      '@prisma/client': 'commonjs @prisma/client',
      'aws-sdk': 'commonjs aws-sdk',
      // Also externalise @aws-sdk/* (v3) — provided by Lambda runtime
      ...Object.fromEntries(
        [
          '@aws-sdk/client-secrets-manager',
          '@aws-sdk/client-dynamodb',
          '@aws-sdk/lib-dynamodb',
          '@aws-sdk/client-rds',
          '@aws-sdk/client-ses',
          '@aws-sdk/client-cloudwatch',
          '@aws-sdk/client-bedrock-runtime',
          '@aws-sdk/client-apigatewaymanagementapi',
          '@aws-sdk/client-s3',
          '@aws-sdk/s3-request-presigner',
        ].map(pkg => [pkg, `commonjs ${pkg}`]),
      ),
    },
    plugins,
    // Merge any extra overrides (e.g. extra plugins)
    ...(overrides.webpackOverrides || {}),
  };
}

module.exports = { createLambdaConfig };
