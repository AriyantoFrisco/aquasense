import type { Metadata } from 'next';
import './globals.css';
export const metadata:Metadata={title:'AquaSense | Water Quality Monitor',description:'Real-time dashboard monitoring kualitas air berbasis ESP32.'};
export default function RootLayout({children}:{children:React.ReactNode}){
  return <html lang="id" suppressHydrationWarning><body>{children}</body></html>;
}
