import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { invoke } from "@tauri-apps/api/core";
import { About } from "./About";
import { I18nProvider } from "./i18n";
import type { Language } from "./i18n";
import { loadLicenses } from "./licenses";

vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn() }));
vi.mock("./licenses", () => ({ loadLicenses: vi.fn() }));

const invokeMock = vi.mocked(invoke);

function renderAbout(language: Language, onClose = () => {}) {
  return render(
    <I18nProvider language={language}>
      <About onClose={onClose} />
    </I18nProvider>,
  );
}

beforeEach(() => {
  invokeMock.mockReset();
  invokeMock.mockImplementation(async (command: string) =>
    command === "get_app_info" ? { productName: "AI Agent Access Inspector", version: "1.2.3" } : undefined,
  );
});

describe("About", () => {
  it.each([
    [
      "en",
      "Built with AI agents. I show how<br>in my workshops: rphki.com",
      "Consulting for software and AI projects:<br>customwebcode.com",
    ],
    [
      "de",
      "Mit KI-Agenten gebaut. Wie das geht, zeige ich<br>in meinen Workshops: rphki.com",
      "Beratung für Software- und KI-Projekte:<br>customwebcode.com",
    ],
  ] as const)("shows the agreed texts (%s)", async (language, workshops, consulting) => {
    const { container } = renderAbout(language);
    expect(await screen.findByRole("heading", { name: "AI Agent Access Inspector" })).toBeInTheDocument();
    expect(screen.getByText("Version 1.2.3")).toBeInTheDocument();
    const paragraphs = [...container.querySelectorAll("p")].map((p) => p.innerHTML.replace(/<\/?button[^>]*>/g, ""));
    expect(paragraphs).toEqual(
      expect.arrayContaining([
        "Copyright 2026 Raphael Kirchner<br>Licence: Apache-2.0 • Icon &amp; photo: all rights reserved<br>" +
          "Powered by open source software",
        "github.com/rphki/ai-agent-access-inspector",
        workshops,
        consulting,
      ]),
    );
  });

  it("has no close button and closes with a click beside it", () => {
    const onClose = vi.fn();
    renderAbout("en", onClose);
    const dialog = screen.getByRole("dialog", { name: "About" });
    expect(dialog).toHaveFocus();
    expect(screen.queryByRole("button", { name: "Close" })).not.toBeInTheDocument();
    dialog.getBoundingClientRect = () => new DOMRect(100, 100, 200, 200);
    fireEvent(dialog, new MouseEvent("pointerdown", { bubbles: true, clientX: 150, clientY: 150 }));
    expect(onClose).not.toHaveBeenCalled();
    fireEvent(dialog, new MouseEvent("pointerdown", { bubbles: true, clientX: 50, clientY: 150 }));
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("opens the links through the backend", async () => {
    const user = userEvent.setup();
    renderAbout("en");
    for (const [name, link] of [
      ["github.com/rphki/ai-agent-access-inspector", "repository"],
      ["rphki.com", "workshops"],
      ["customwebcode.com", "consulting"],
    ]) {
      await user.click(screen.getByRole("link", { name }));
      expect(invokeMock).toHaveBeenLastCalledWith("open_app_link", { link });
    }
  });

  it("lists the libraries with copyright and license text", async () => {
    vi.mocked(loadLicenses).mockResolvedValue({
      libraries: [
        { name: "alpha", version: "1.0.0", license: "MIT", copyright: ["Copyright A"], source: "https://a", texts: [1] },
      ],
      texts: ["other text", "text of alpha"],
    });
    const user = userEvent.setup();
    renderAbout("en");
    await user.click(screen.getByRole("button", { name: "open source software" }));
    expect(screen.getByRole("dialog")).toHaveFocus();
    const summary = await screen.findByText("alpha");
    expect(screen.queryByText("text of alpha")).not.toBeInTheDocument();
    const details = summary.closest("details")!;
    details.open = true;
    details.dispatchEvent(new Event("toggle"));
    expect(await screen.findByText("text of alpha")).toBeInTheDocument();
    expect(screen.getByText("Copyright A")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Back" }));
    expect(screen.getByRole("link", { name: "rphki.com" })).toBeInTheDocument();
  });
});
