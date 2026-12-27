// Record the initial baseline without replacing any differing installation.
try {
  require('./sync.cjs')({installOnly:true});
} catch (error) {
  console.error(error.message);
  process.exitCode = 2;
}
