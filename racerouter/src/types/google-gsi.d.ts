export {};

declare global {
    interface Window {
        google?: {
            accounts: {
                oauth2: {
                    initCodeClient: (config: any) => { requestCode: () => void };
                };
            };
        };
    }
}