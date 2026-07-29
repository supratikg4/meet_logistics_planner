'use client';

import { useState } from 'react';
import Script from 'next/script';
import { CONFIG } from '@/config/env';

export default function LoginPage() {
    // Tracks whether Google Identity Services script has finished loading or not
    const [isScriptLoaded, setIsScriptLoaded] = useState(false);

    // Callback triggered when Google GSI script finishes loading in browser
    const initializeGoogleSignIn = () => {
        setIsScriptLoaded(true);
    };

    // Initiates Google OAuth authorization in popup window
    const handleLoginClick = () => {
        // Ensure Google GSI library is loaded on window
        if (!window.google || !window.google.accounts) {
            alert("Google script still loading. Please try again in a moment.");
            return;
        }

        // Dynamically calculate the correct redirect string based on environment
        const redirectUri = window.location.hostname === 'localhost' ? CONFIG.routes.localRedirect : CONFIG.routes.prodRedirect;

        // Initialize OAuth client
        const client = window.google.accounts.oauth2.initCodeClient({
            client_id: CONFIG.google.clientId,
            // Request scopes for user profile, Google Sheets editing, Drive metadata reading
            scope: 'https://www.googleapis.com/auth/userinfo.profile https://www.googleapis.com/auth/spreadsheets https://www.googleapis.com/auth/drive.metadata.readonly',
            ux_mode: 'popup',
            redirect_uri: redirectUri,
            callback: (response: any) => {
                // Google sends single-use authorization code once user approves
                if (response.code) {
                    console.log("Auth Code Received:", response.code);
                    // Redirect the user to local dashboard page with the code via URL parameter
                    window.location.href = `/dashboard?code=${response.code}`;
                }
            },
        });

        // Open Google authentication popup
        client.requestCode();
    }

    return (
        <>
            {/* Using strategy="lazyOnload" avoids the preload browser warning */}
            <Script 
                src="https://accounts.google.com/gsi/client" 
                strategy="lazyOnload"
                onLoad={initializeGoogleSignIn}
            />

            {/* Centered card container styling */}
            <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100vh', backgroundColor: '#f5f5f7' }}>
                <div style={{ background: 'white', padding: '40px', borderRadius: '12px', boxShadow: '0 4px 12px rgba(0,0,0,0.1)', textAlign: 'center', width: '320px' }}>
                    <h1 style={{ fontSize: '28px', marginBottom: '8px', color: '#333', fontFamily: 'sans-serif' }}>RaceRouter</h1>
                    <p style={{ color: '#666', fontSize: '16px', marginBottom: '30px', fontFamily: 'sans-serif' }}>Sign in with Google to sync club sheets</p>
                    
                    <button 
                        onClick={handleLoginClick}
                        style={{ 
                            backgroundColor: '#fff', 
                            color: '#757575', 
                            border: '1px solid #ddd', 
                            padding: '12px 24px', 
                            borderRadius: '4px', 
                            fontSize: '14px', 
                            fontWeight: '500', 
                            cursor: 'pointer', 
                            display: 'inline-flex', 
                            alignItems: 'center', 
                            gap: '10px', 
                            boxShadow: '0 1px 3px rgba(0,0,0,0.08)',
                            opacity: isScriptLoaded ? 1 : 0.7
                        }}
                    >
                        <svg width="18" height="18" viewBox="0 0 18 18">
                            <path d="M17.64 9.2c0-.63-.06-1.25-.16-1.84H9v3.47h4.84c-.21 1.12-.84 2.07-1.79 2.7l2.78 2.16c1.63-1.5 2.57-3.71 2.57-6.49z" fill="#4285F4"/>
                            <path d="M9 18c2.43 0 4.47-.8 5.96-2.2l-2.78-2.16c-.77.52-1.76.83-3.18.83-2.75 0-5.08-1.86-5.91-4.36L.27 12.5C1.98 15.91 5.4 18 9 18z" fill="#34A853"/>
                            <path d="M3.09 10.11c-.22-.66-.35-1.37-.35-2.11s.13-1.45.35-2.11L.27 3.59C-.36 4.87-.71 6.32-.71 7.85s.36 2.98.98 4.26l2.82-2z" fill="#FBBC05"/>
                            <path d="M9 3.58c1.32 0 2.5.45 3.44 1.35L15 2.3C13.46.86 11.42 0 9 0 5.4 0 1.98 2.09.27 5.5l3.09 2.41c.83-2.5 3.16-4.33 5.91-4.33z" fill="#EA4335"/>
                        </svg>
                        Continue with Google
                    </button>
                </div>
            </div>
        </>
    );
}