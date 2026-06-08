import React from "react";
import { Navigate, useLocation } from "react-router-dom";

/** Redirige la ruta antigua /categories a la página unificada de Categorías. */
const CategoriesRedirect: React.FC = () => {
  const location = useLocation();
  return <Navigate to="/savings" replace state={location.state} />;
};

export default CategoriesRedirect;
