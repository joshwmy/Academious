import { Link } from "react-router-dom";
import { Message } from "../components/States";
import { useDocumentTitle } from "../hooks/useDocumentTitle";

export function NotFoundPage() {
  useDocumentTitle("Page not found");
  return (
    <div className="page">
      <Message level={1} title="This page doesn’t exist" action={<Link className="button" to="/mix">Go to your mix</Link>}>
        <p>The link may be old or mistyped.</p>
      </Message>
    </div>
  );
}
