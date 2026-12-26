"use client";
import dynamic from "next/dynamic";
import "swagger-ui-react/swagger-ui.css";
const SwaggerUI = dynamic(() => import("swagger-ui-react"), {
  ssr: false,
  loading: () => <p>正在載入 Swagger…</p>,
});
export function SwaggerViewer() {
  return (
    <SwaggerUI
      url="/api/openapi"
      docExpansion="list"
      defaultModelsExpandDepth={0}
      persistAuthorization={false}
      requestInterceptor={(request) => {
        request.credentials = "same-origin";
        return request;
      }}
    />
  );
}
