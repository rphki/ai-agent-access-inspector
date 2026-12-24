import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { invoke } from "@tauri-apps/api/core";
import { About } from "./About";
import { I18nProvider } from "./i18n";
import type { Language } from "./i18n";
import { loadLicenses } from "./licenses";

vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn() }));
vi.mock("./licenses", () => ({ loadLicenses: vi.fn() }));

const invokeMock = vi.mocked(invoke);

function renderAbout(language: Language) {
  return render(
    <I18nProvider language={language}>
      <About />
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
      "Version 1.2.3",
      "Third-Party Licenses",
      "Built with AI agents. I teach how in workshops: rphki.com",
      "Consulting for your own software and AI projects: customwebcode.com",
    ],
    [
      "de",
      "Version 1.2.3",
      "Lizenzen von Drittanbietern",
      "Mit KI-Agenten gebaut. Wie das geht, zeige ich in Workshops: rphki.com",
      "Beratung für eigene Software- und KI-Projekte: customwebcode.com",
    ],
  ] as const)("shows the agreed texts (%s)", async (language, version, licenses, workshops, consulting) => {
    const { container } = renderAbout(language);
    expect(await screen.findByRole("heading", { name: "AI Agent Access Inspector" })).toBeInTheDocument();
    expect(screen.getByText(version)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: licenses })).toBeInTheDocument();
    const paragraphs = [...container.querySelectorAll("p")];
    expect(paragraphs.map((p) => p.textContent)).toEqual(expect.arrayContaining([workshops, consulting]));
    expect(paragraphs.map((p) => p.innerHTML)).toContain(
      "Copyright 2026 Raphael Kirchner<br>Code: Apache-2.0, icon: all rights reserved",
    );
  });

  it("opens the links through the backend", async () => {
    const user = userEvent.setup();
    renderAbout("en");
    for (const [name, link] of [
      ["GitHub", "repository"],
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
    await user.click(screen.getByRole("button", { name: "Third-Party Licenses" }));
    const summary = await screen.findByText("alpha");
    expect(screen.queryByText("text of alpha")).not.toBeInTheDocument();
    const details = summary.closest("details")!;
    details.open = true;
    details.dispatchEvent(new Event("toggle"));
    expect(await screen.findByText("text of alpha")).toBeInTheDocument();
    expect(screen.getByText("Copyright A")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Back" }));
    expect(screen.getByRole("link", { name: "GitHub" })).toBeInTheDocument();
  });
});
