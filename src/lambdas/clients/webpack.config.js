const path = require('path');
const CopyPlugin = require('copy-webpack-plugin');

module.exports = {
  entry: './src/handler-prisma.ts',
  target: 'node',
  mode: 'production',
  module: {
    rules: [
      {
        test: /\.ts$/,
        use: 'ts-loader',
        exclude: /node_modules/,
      },
    ],
  },
  resolve: {
    extensions: ['.ts', '.js'],
    modules: [
      path.resolve(__dirname, '../../../node_modules'),
      'node_modules'
    ]
  },
  output: {
    filename: 'handler.js',
    path: path.resolve(__dirname, 'dist'),
    libraryTarget: 'commonjs2',
  },
  externals: {
    // Only externalize AWS SDK as it's provided by Lambda runtime
    '@aws-sdk/client-secrets-manager': '@aws-sdk/client-secrets-manager'
  },
  optimization: {
    minimize: false
  },
  plugins: [
    new CopyPlugin({
      patterns: [
        {
          from: path.resolve(__dirname, '../../../node_modules/.prisma/client'),
          to: path.resolve(__dirname, 'dist', 'node_modules/.prisma/client'),
        },
      ],
    }),
  ],
};
