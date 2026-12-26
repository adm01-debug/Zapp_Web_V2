 import { useEffect } from 'react';
 
 interface KeyboardNavigationOptions {
   goBack: () => void;
   goForward: () => void;
   setCurrentView: (viewId: string) => void;
   canGoBack: boolean;
 }
 
 /** Janelas e menus que são donos do Esc enquanto estão abertos. */
 const OVERLAY_ABERTO = [
   '[data-state="open"][role="dialog"]',
   '[data-state="open"][role="alertdialog"]',
   '[data-state="open"][role="menu"]',
   '[data-state="open"][role="listbox"]',
   '[aria-modal="true"]',
 ].join(',');
 
 export function useKeyboardNavigation({
   goBack,
   goForward,
   setCurrentView,
   canGoBack
 }: KeyboardNavigationOptions) {
   useEffect(() => {
     // Lido na captura, antes de o overlay tratar a tecla: na fase de bolha ele já fechou e
     // o mesmo Esc fecharia a janela e ainda trocaria de tela, perdendo o que foi digitado.
     let overlayNoInicio = false;
     const lerOverlay = (e: KeyboardEvent) => {
       if (e.key === 'Escape') overlayNoInicio = !!document.querySelector(OVERLAY_ABERTO);
     };
 
     const handleKeyDown = (e: KeyboardEvent) => {
       const target = e.target as HTMLElement;
       const isInput = target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable;
 
       if (e.altKey && e.key === 'ArrowLeft') {
         e.preventDefault();
         goBack();
       } else if (e.altKey && e.key === 'ArrowRight') {
         e.preventDefault();
         goForward();
       } else if (e.key === 'Escape' && !isInput && !e.defaultPrevented) {
         if (!overlayNoInicio && canGoBack) {
           goBack();
         }
       } else if (e.altKey && e.key === 'Home') {
         e.preventDefault();
         setCurrentView('inbox');
       }
     };
     window.addEventListener('keydown', lerOverlay, true);
     window.addEventListener('keydown', handleKeyDown);
     return () => {
       window.removeEventListener('keydown', lerOverlay, true);
       window.removeEventListener('keydown', handleKeyDown);
     };
   }, [goBack, goForward, canGoBack, setCurrentView]);
 }