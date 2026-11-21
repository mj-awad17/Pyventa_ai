import { Navigate, Route, Routes } from "react-router-dom";
import Landing from "../components/Landing";
import CreateNotebook from "../components/CreateNotebook";
import Processing from "../components/Processing";
import PreviewNotebook from "../components/PreviewNotebook";
import MyNotebooks from "../components/MyNotebooks";
import { Login, Signup } from "../components/AuthForms";

export default function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<Landing />} />
      <Route path="/create" element={<CreateNotebook />} />
      <Route path="/notebook/:id/processing" element={<Processing />} />
      <Route path="/notebook/:id" element={<PreviewNotebook />} />
      <Route path="/login" element={<Login />} />
      <Route path="/signup" element={<Signup />} />
      <Route path="/my-notebooks" element={<MyNotebooks />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
