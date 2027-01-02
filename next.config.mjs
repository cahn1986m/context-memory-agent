import path from "node:path";

/** @type {import('next').NextConfig} */
const nextConfig = {
  serverExternalPackages: ["@prisma/client", "prisma"],
  outputFileTracingRoot: path.resolve("."),
  // العنوان الظاهر صار /user. العناوين القديمة بتحوّل (مع ?lang و?view و?plan)
  // كرمال الإشعارات القديمة والتطبيق المثبّت عالتلفون.
  async redirects() {
    return [
      { source: "/patient", destination: "/user", permanent: true },
      { source: "/patient/report", destination: "/user/report", permanent: true },
    ];
  },
};

export default nextConfig;
