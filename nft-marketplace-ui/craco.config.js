const webpack = require('webpack');
const path = require('path');

module.exports = {
  webpack: {
    configure: (webpackConfig, { env, paths }) => {
      // Add fallbacks for Node.js modules
      webpackConfig.resolve.fallback = {
        ...webpackConfig.resolve.fallback,
        crypto: require.resolve('crypto-browserify'),
        stream: require.resolve('stream-browserify'),
        assert: require.resolve('assert'),
        http: require.resolve('stream-http'),
        https: require.resolve('https-browserify'),
        os: require.resolve('os-browserify'),
        url: require.resolve('url'),
        path: require.resolve('path-browserify'),
        process: require.resolve('process/browser'),
        fs: false,
        net: false,
        tls: false,
      };

      // Enhanced aliases for ESM compatibility - more comprehensive
      webpackConfig.resolve.alias = {
        ...webpackConfig.resolve.alias,
        'process/browser.js': require.resolve('process/browser'),
        'process/browser': require.resolve('process/browser'),
        // Direct file path mapping
        [path.resolve(__dirname, 'node_modules/process/browser')]: require.resolve('process/browser'),
        [path.resolve(__dirname, 'node_modules/process/browser.js')]: require.resolve('process/browser'),
      };

      // Add plugins
      webpackConfig.plugins.push(
        new webpack.ProvidePlugin({
          process: 'process/browser',
          Buffer: ['buffer', 'Buffer'],
        }),
        new webpack.DefinePlugin({
          'global': 'globalThis',
        }),
        // Add normal module replacement plugin
        new webpack.NormalModuleReplacementPlugin(
          /^process\/browser$/,
          require.resolve('process/browser')
        ),
        new webpack.NormalModuleReplacementPlugin(
          /^process\/browser\.js$/,
          require.resolve('process/browser')
        )
      );

      // Ignore warnings
      webpackConfig.ignoreWarnings = [
        /Failed to parse source map/,
        /Critical dependency: the request of a dependency is an expression/,
        /Module not found: Error: Can't resolve 'process\/browser'/,
        /BREAKING CHANGE: The request 'process\/browser' failed to resolve/,
      ];

      // Enhanced rule for ESM modules
      webpackConfig.module.rules.unshift({
        test: /\.m?js$/,
        type: 'javascript/auto',
        resolve: {
          fullySpecified: false,
        },
      });

      // Additional rule for @reown packages specifically
      webpackConfig.module.rules.unshift({
        test: /node_modules\/@reown\/.*\.js$/,
        type: 'javascript/auto',
        resolve: {
          fullySpecified: false,
        },
      });

      return webpackConfig;
    },
  },
}; 