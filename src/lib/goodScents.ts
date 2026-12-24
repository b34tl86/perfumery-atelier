import { isValidCas } from "./onlineLookup";

export const GOOD_SCENTS = "https://www.thegoodscentscompany.com";

/** A CAS number finds the one material; a name can match many. */
export const goodScentsTerm = ({ name, cas }: { name: string; cas: string }) => (isValidCas(cas.trim()) ? cas.trim() : name.trim());

/**
 * Opens the site's own search in a new tab. The site asks programs not to use
 * its search, so the person looks and picks the page; the app never searches it.
 * It only takes a posted form, and the editor is itself a form, so one is made here.
 */
export function openGoodScents(term: string) {
  const form = document.createElement("form");
  form.method = "POST";
  form.action = `${GOOD_SCENTS}/search.php`;
  form.target = "_blank";
  form.rel = "noopener noreferrer";
  const input = document.createElement("input");
  input.type = "hidden";
  input.name = "qName";
  input.value = term;
  form.append(input);
  document.body.append(form);
  form.submit();
  form.remove();
}
