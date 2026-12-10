import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";

import { ChatRichText } from "../ChatRichText";
import { I18nProvider } from "../../i18n/I18nContext";

describe("ChatRichText", () => {
  it("texto plano sin marcas se pinta igual", () => {
    render(<ChatRichText text="Hola, ¿cómo estás?" />);
    expect(screen.getByText("Hola, ¿cómo estás?")).toBeTruthy();
  });

  it("negrita, cursiva y código", () => {
    const { container } = render(
      <ChatRichText text="Toma **dos** pastillas *hoy* y mide `HbA1c`" />,
    );
    expect(container.querySelector("strong.md-b")?.textContent).toBe("dos");
    expect(container.querySelector("em.md-i")?.textContent).toBe("hoy");
    expect(container.querySelector("code.md-code")?.textContent).toBe("HbA1c");
  });

  it("listas con guion y numeradas", () => {
    const { container } = render(
      <ChatRichText text={"- Manzana\n- Avena\n\n1. Cena\n2. Dormir"} />,
    );
    expect(container.querySelectorAll("ul.md-list li")).toHaveLength(2);
    expect(container.querySelectorAll("ol.md-list li")).toHaveLength(2);
  });

  it("enlaces externos con rel seguro", () => {
    const { container } = render(
      <ChatRichText text="Ver [guía](https://ejemplo.com/x)" />,
    );
    const a = container.querySelector("a.md-link");
    expect(a?.getAttribute("href")).toBe("https://ejemplo.com/x");
    expect(a?.getAttribute("rel")).toBe("noreferrer");
  });

  it("sin texto muestra indicador escribiendo, no burbuja vacía", () => {
    const { container } = render(<I18nProvider><ChatRichText text="" /></I18nProvider>);
    expect(container.querySelector(".typing")).toBeTruthy();
    // AWA-202: la etiqueta accesible sale del diccionario, no fija en español.
    expect(container.querySelector(".typing")?.getAttribute("aria-label")).toBeTruthy();
  });

  it("separador --- se pinta como hr y no como texto literal", () => {
    const { container } = render(
      <ChatRichText text={"Resumen\n\n---\n\nSiguiente paso"} />,
    );
    expect(container.querySelectorAll("hr.md-hr")).toHaveLength(1);
    expect(container.textContent).not.toContain("---");
    expect(container.querySelectorAll("p")).toHaveLength(2);
  });

  it("guiones dentro de una frase no se convierten en separador", () => {
    const { container } = render(<ChatRichText text="Ayuno --- 12 horas" />);
    expect(container.querySelector("hr")).toBeNull();
  });

  it("no inyecta HTML crudo (XSS)", () => {
    const { container } = render(
      <ChatRichText text={"<img src=x onerror=alert(1)> **ok**"} />,
    );
    expect(container.querySelector("img")).toBeNull();
    expect(container.querySelector("strong.md-b")?.textContent).toBe("ok");
  });
});
