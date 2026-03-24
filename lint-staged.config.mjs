const stagedConfig = {
  '*.{ts,tsx,js,jsx,mjs,cjs}': ['eslint --fix --max-warnings 0', 'one-automation format --write'],
  '*.{json,md,yml,yaml,css,scss,html}': ['one-automation format --write'],
};

export default stagedConfig;
