export const CONFIG = {
    google: {
        clientId: '684584404388-ahetn1ejn95lls0ek94t9kff551hcokh.apps.googleusercontent.com', // RaceRouter_OAuthClient Client ID
        clientSecret: process.env.GOOGLE_CLIENT_SECRET || '', // Client secret
    },
    routes: {
        localRedirect: 'http://localhost:3000',
        prodRedirect: 'https://racerouter.app/api/auth/callback/google',
    }
};

// Fail fast at boot time if the server environment is missing keys
if (typeof window === 'undefined' && !CONFIG.google.clientSecret) {
    throw new Error('CRITICAL: GOOGLE_CLIENT_SECRET environmental variable is missing.');
}