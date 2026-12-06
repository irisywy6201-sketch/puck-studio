import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { App as AntApp, ConfigProvider } from "antd";
import zhTW from "antd/locale/zh_TW";
import "@puckeditor/core/puck.css";
import "./styles.css";
import ProjectsPage from "./pages/ProjectsPage.jsx";
import ProjectPage from "./pages/ProjectPage.jsx";
import EditorPage from "./pages/EditorPage.jsx";
import PreviewPage from "./pages/PreviewPage.jsx";

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <ConfigProvider locale={zhTW}>
      <AntApp>
        <BrowserRouter>
          <Routes>
            <Route path="/" element={<ProjectsPage />} />
            <Route path="/p/:pid" element={<ProjectPage />} />
            <Route path="/p/:pid/:pageId" element={<PreviewPage />} />
            <Route path="/p/:pid/:pageId/edit" element={<EditorPage />} />
          </Routes>
        </BrowserRouter>
      </AntApp>
    </ConfigProvider>
  </StrictMode>,
);
