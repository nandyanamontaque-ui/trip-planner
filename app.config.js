// Reads app.json and lets the build set a sub-path (GitHub Pages serves the site at /trip-planner/).
module.exports = ({ config }) => ({
  ...config,
  experiments: { ...config.experiments, baseUrl: process.env.EXPO_BASE_URL || undefined },
});
