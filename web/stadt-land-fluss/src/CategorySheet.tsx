import { useState } from "react";
import type { FormEvent } from "react";

import { CATEGORIES, drawCategories } from "./game.ts";
import type { Settings } from "./game.ts";
import { Sheet } from "./Sheet.tsx";

type Props = {
    open: boolean;
    onClose: () => void;
    settings: Settings;
    onChange: (settings: Partial<Settings>) => void;
};

export function CategorySheet({ open, onClose, settings, onChange }: Props) {
    const { categories, ownCategories } = settings;
    const [text, setText] = useState("");

    const toggle = (category: string) =>
        onChange({
            categories: categories.includes(category)
                ? categories.filter(c => c !== category)
                : [...categories, category],
        });

    const remove = (category: string) =>
        onChange({
            categories: categories.filter(c => c !== category),
            ownCategories: ownCategories.filter(c => c !== category),
        });

    const add = (event: FormEvent) => {
        event.preventDefault();
        const name = text.trim();
        if (!name) return;
        setText("");
        const known = [...CATEGORIES, ...ownCategories].find(c => c.toLowerCase() === name.toLowerCase());
        const category = known ?? name;
        onChange({
            categories: categories.includes(category) ? categories : [...categories, category],
            ownCategories: known ? ownCategories : [...ownCategories, category],
        });
    };

    return (
        <Sheet open={open} onClose={onClose} title="Kategorien">
            <button className="surprise" onClick={() => onChange({ categories: drawCategories(settings) })}>
                <svg viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M3 7h3.5c5 0 6 10 11 10H21M3 17h3.5c1.8 0 3-1.3 4-3M13.5 10c1-1.7 2.2-3 4-3H21M18 4l3 3-3 3M18 14l3 3-3 3" />
                </svg>
                Zufällige Auswahl
            </button>
            <div className="chips">
                {CATEGORIES.map(category => (
                    <button key={category} aria-pressed={categories.includes(category)} onClick={() => toggle(category)}>
                        {category}
                    </button>
                ))}
                {ownCategories.map(category => (
                    <span className="own" key={category}>
                        <button aria-pressed={categories.includes(category)} onClick={() => toggle(category)}>
                            {category}
                        </button>
                        <button aria-label={`${category} löschen`} onClick={() => remove(category)}>
                            ×
                        </button>
                    </span>
                ))}
            </div>
            <form onSubmit={add}>
                <input
                    value={text}
                    onChange={event => setText(event.target.value)}
                    placeholder="Eigene Kategorie"
                    aria-label="Eigene Kategorie"
                    maxLength={24}
                    enterKeyHint="done"
                    autoComplete="off"
                />
                <button disabled={!text.trim()}>Hinzufügen</button>
            </form>
        </Sheet>
    );
}
