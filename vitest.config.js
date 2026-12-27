import { defineConfig } from 'vitest/config';
import vue from '@vitejs/plugin-vue';
import path from 'path';

export default defineConfig({
    plugins: [vue()],
    test: {
        environment: 'jsdom',
        setupFiles: ['./src/test/setup.js'],
        // A few dialog tests are timing-sensitive on a loaded machine, and this
        // suite now gates every frontend deploy.
        retry: process.env.CI ? 2 : 0,
    },
    resolve: {
        // shared/ is a source-only package. Views here import things the
        // consuming apps provide but shared itself does not install or alias,
        // so those specifiers are pointed at test stubs. Order matters: the
        // more specific finds must come first.
        alias: [
            // Installed by the consuming apps, not by shared's devDependencies.
            { find: 'vue-multiselect/dist/vue-multiselect.min.css', replacement: path.resolve(__dirname, './src/test/stubs/vue-multiselect.css') },
            { find: 'vue-multiselect/dist/vue-multiselect.css', replacement: path.resolve(__dirname, './src/test/stubs/vue-multiselect.css') },
            { find: /^vue-multiselect$/, replacement: path.resolve(__dirname, './src/test/stubs/vue-multiselect.js') },
            // CKEditor is installed by the consuming apps, not by shared's devDependencies.
            { find: 'ckeditor5/ckeditor5.css', replacement: path.resolve(__dirname, './src/test/stubs/ckeditor5.css') },
            { find: /^ckeditor5$/, replacement: path.resolve(__dirname, './src/test/stubs/ckeditor5.js') },
            { find: /^@ckeditor\/ckeditor5-vue$/, replacement: path.resolve(__dirname, './src/test/stubs/ckeditor5-vue.js') },
            // Gaming-system stores that live in the consuming app, not in shared/.
            { find: /^@\/stores\/(classes|races|gamingSystems)$/, replacement: path.resolve(__dirname, './src/test/stubs/host-app-stores.js') },
            // AWS Amplify is provided by the consuming apps; several stores/composables
            // import it unconditionally at module scope (see the stub files for detail).
            { find: /^aws-amplify\/auth$/, replacement: path.resolve(__dirname, './src/test/stubs/aws-amplify-auth.js') },
            { find: /^@aws-amplify\/auth$/, replacement: path.resolve(__dirname, './src/test/stubs/aws-amplify-auth.js') },
            { find: /^aws-amplify\/utils$/, replacement: path.resolve(__dirname, './src/test/stubs/aws-amplify-utils.js') },
            { find: '@shared', replacement: path.resolve(__dirname, './src') },
        ],
    },
});
