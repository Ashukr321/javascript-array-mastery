import Link from "next/link";
import ReactMarkdown, { type ExtraProps } from "react-markdown";
import rehypeHighlight from "rehype-highlight";
import rehypeRaw from "rehype-raw";
import remarkGfm from "remark-gfm";
import CodeBlock from "@/components/CodeBlock";
import {
    assetUrl,
    getContent,
    resolveLink,
    resolveRef,
    svgSize,
} from "@/lib/content";

type Element = NonNullable<ExtraProps["node"]>;

/** Renders a note. `dir` is the note's repo-relative folder, used to resolve relative links/images. */
export default function Markdown({ body, dir }: { body: string; dir: string }) {
    const { assets } = getContent();
    const resolve = (src: string) => {
        const local = resolveRef(src, dir);
        const url = local
            ? assets.includes(local)
                ? assetUrl(local)
                : null
            : /^https?:/i.test(src)
              ? src
              : null;
        return { local, url };
    };
    return (
        <ReactMarkdown
            remarkPlugins={[remarkGfm]}
            rehypePlugins={[rehypeRaw, rehypeHighlight]}
            components={{
                // eslint-disable-next-line @typescript-eslint/no-unused-vars -- drop the AST node so it isn't put on the DOM
                pre({ node, ...props }) {
                    return <CodeBlock {...props} />;
                },
                a({ href, children }) {
                    const to = href ? resolveLink(href, dir) : null;
                    if (!to) return <span>{children}</span>;
                    if (/^https?:/i.test(to))
                        return (
                            <a
                                href={to}
                                target="_blank"
                                rel="noopener noreferrer"
                            >
                                {children}
                            </a>
                        );
                    if (
                        to.startsWith("/content/") ||
                        to.startsWith("#") ||
                        /^[a-z]+:/i.test(to)
                    )
                        return <a href={to}>{children}</a>;
                    return <Link href={to}>{children}</Link>;
                },
                img({ src, alt }) {
                    if (typeof src !== "string") return null;
                    const { url } = resolve(src);
                    if (!url) return null;
                    return (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                            src={url}
                            alt={alt ?? ""}
                            loading="lazy"
                            className="rounded-lg"
                        />
                    );
                },
                // <picture> with a prefers-color-scheme dark <source> (what GitHub shows): here the
                // site's own theme toggle picks the image. Wide diagrams scroll instead of shrinking past 85%.
                picture({ node }) {
                    const kids = (node?.children ?? []).filter(
                        (c): c is Element => c.type === "element",
                    );
                    const img = kids.find((c) => c.tagName === "img");
                    const source = kids.find(
                        (c) =>
                            c.tagName === "source" &&
                            String(c.properties.media).includes("dark"),
                    );
                    const light = resolve(String(img?.properties.src ?? ""));
                    const dark = resolve(
                        String([source?.properties.srcSet ?? ""].flat()[0]),
                    );
                    if (!light.url || !light.local) return null;
                    const { width } = svgSize(light.local);
                    const size = width
                        ? { maxWidth: width, minWidth: width * 0.85 }
                        : undefined;
                    const alt = String(img?.properties.alt ?? "");
                    return (
                        <span className="not-prose my-6 block overflow-x-auto">
                            {[light, dark].map(
                                (v, i) =>
                                    v.url && (
                                        // eslint-disable-next-line @next/next/no-img-element
                                        <img
                                            key={v.url}
                                            src={v.url}
                                            alt={alt}
                                            loading="lazy"
                                            style={size}
                                            className={`w-full rounded-lg ${
                                                dark.url
                                                    ? i
                                                        ? "hidden dark:block"
                                                        : "dark:hidden"
                                                    : ""
                                            }`}
                                        />
                                    ),
                            )}
                        </span>
                    );
                },
                table({ children }) {
                    return (
                        <div className="overflow-x-auto">
                            <table>{children}</table>
                        </div>
                    );
                },
            }}
        >
            {body}
        </ReactMarkdown>
    );
}
