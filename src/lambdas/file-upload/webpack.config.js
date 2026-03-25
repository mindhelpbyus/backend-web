const path = require('path');
const CopyWebpackPlugin = require('copy-webpack-plugin');

module.exports = {
  entry: './src/handler.ts',
  target: 'node',
  mode: 'production',
  module: {
    rules: [
      {
        test: /\.ts$/,
        use: {
          loader: 'ts-loader',
          options: {
            transpileOnly: true,
            configFile: path.resolve(__dirname, 'tsconfig.json'),
            onlyCompileBundledFiles: true,
          }
        },
        exclude: /node_modules/,
      },
    ],
  },
  resolve: {
    extensions: ['.ts', '.js'],
    modules: [
      path.resolve(__dirname, 'node_modules'),
      'node_modules',
    ],
  },
  output: {
    filename: 'handler.js',
    path: path.resolve(__dirname, 'dist'),
    libraryTarget: 'commonjs2',
  },
  externals: {
    '@prisma/client': 'commonjs @prisma/client',
    'aws-sdk': 'commonjs aws-sdk',
  },
  plugins: [
    new CopyWebpackPlugin({
      patterns: [
        {
          from: path.resolve(__dirname, '../../../layers/prisma-engine/nodejs/node_modules/.prisma/client'),
          to: 'node_modules/.prisma/client',
          filter: (resourcePath) => {
            // Only copy the Linux binary for Lambda, exclude other platform binaries
            if (resourcePath.includes('.node')) {
              return resourcePath.includes('linux-musl') || resourcePath.includes('rhel-openssl');
            }
            return true;
          },
        },
        {
          from: path.resolve(__dirname, '../../../layers/prisma-engine/nodejs/node_modules/@prisma/client'),
          to: 'node_modules/@prisma/client',
        },
      ],
    }),
  ],
};
