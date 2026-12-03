// What an unbuilt tab shows. UI agents replace the tab's index.jsx; this goes away with the last one.
import { Card } from "./Card.jsx";

export const Placeholder = ({ name }) => <Card><p class="empty" data-placeholder={name}>{name} is not built yet.</p></Card>;
