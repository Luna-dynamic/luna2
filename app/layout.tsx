export const metadata = {
  title: "Luna 3D Printing – Instant Quote",
  description: "Upload an STL or OBJ, choose your material, and get an instant 3D printing quote from Luna Dynamics.",
};

// When embedding in the main Luna site, delete this file and keep only app/3d-printing/*.
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
