import firebaseRulesPlugin from '@firebase/eslint-plugin-security-rules';

export default [
  {
    ignores: ['dist/**/*', 'dist-single/**/*', 'node_modules/**/*', 'public/**/*', 'desktop/**/*'],
  },
  firebaseRulesPlugin.configs['flat/recommended'],
];
