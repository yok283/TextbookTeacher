import Landing from "./screens/Landing";
import PcApp from "./screens/PcApp";
import MobileApp from "./screens/MobileApp";
import { getRole } from "./lib/session";

export default function App() {
  const role = getRole();
  return role === "pc" ? <PcApp /> : role === "mobile" ? <MobileApp /> : <Landing />;
}
