import { getDefaultApp } from "../../../server/app.js";

export default function handler(request, response) {
  return getDefaultApp()(request, response);
}
