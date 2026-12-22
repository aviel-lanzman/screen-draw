import js from '@eslint/js';

// GNOME Shell (GJS) globals available to extensions.
const gjsGlobals = {
    global: 'readonly',
    log: 'readonly',
    logError: 'readonly',
    imports: 'readonly',
    console: 'readonly',
};

export default [
    {ignores: ['node_modules/', '.claude/', 'screen_draw/', 'tests/']},
    js.configs.recommended,
    {
        files: ['extension/**/*.js'],
        languageOptions: {ecmaVersion: 2024, sourceType: 'module', globals: gjsGlobals},
        rules: {
            indent: ['error', 4],
            quotes: ['error', 'single', {avoidEscape: true}],
            semi: ['error', 'always'],
            'no-unused-vars': ['error', {argsIgnorePattern: '^_'}],
        },
    },
];
