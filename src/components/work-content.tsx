import ReactMarkdown from "react-markdown";
import type { Block, ImageMap, ImageRef, WorkDocument } from "@/lib/content";
export function ContentImage({
  image,
  images,
  hero = false,
}: {
  image: ImageRef;
  images: ImageMap;
  hero?: boolean;
}) {
  const src = images[image.assetId];
  return (
    <figure
      className={`content-image image-${image.width} ${hero ? "hero-image" : ""}`}
    >
      {src ? (
        <img
          src={src}
          alt={image.alt}
          loading={hero ? "eager" : "lazy"}
          style={{ objectPosition: image.position }}
        />
      ) : (
        <div className="image-placeholder">
          <span>↗</span>
          <p>在素材庫選擇圖片</p>
        </div>
      )}
      {image.caption && <figcaption>{image.caption}</figcaption>}
    </figure>
  );
}
export function Markdown({ text }: { text: string }) {
  return (
    <div className="prose">
      <ReactMarkdown
        skipHtml
        allowedElements={[
          "p",
          "strong",
          "em",
          "ul",
          "ol",
          "li",
          "a",
          "h3",
          "h4",
          "blockquote",
          "br",
          "code",
        ]}
        components={{
          a: ({ children, ...props }) => (
            <a {...props} target="_blank" rel="noopener noreferrer">
              {children}
            </a>
          ),
        }}
      >
        {text}
      </ReactMarkdown>
    </div>
  );
}
export function WorkHeader({
  document,
  images,
}: {
  document: WorkDocument;
  images: ImageMap;
}) {
  const m = document.meta;
  return (
    <header className="work-heading">
      <div className="eyebrow">DCT 18TH / GRADUATION PROJECT</div>
      <h1>{m.title || "未命名作品"}</h1>
      <p className="work-english">{m.titleEn}</p>
      <p className="work-summary">
        {m.summary || "在這裡，開始你的作品故事。"}
      </p>
      <div className="tags">
        {m.tags.map((t, i) => (
          <span key={i}>{t}</span>
        ))}
      </div>
      <ContentImage image={m.hero} images={images} hero />
    </header>
  );
}
export function BlockView({
  block,
  document,
  images,
}: {
  block: Block;
  document: WorkDocument;
  images: ImageMap;
}) {
  switch (block.type) {
    case "Heading":
      return (
        <h2
          className={`block-heading heading-${block.props.size}`}
          style={{ textAlign: block.props.align }}
        >
          {block.props.text}
        </h2>
      );
    case "Paragraph":
      return (
        <section className="content-block">
          <Markdown text={block.props.text} />
        </section>
      );
    case "Image":
      return (
        <section className="content-block">
          <ContentImage image={block.props.image} images={images} />
        </section>
      );
    case "ImageText":
      return (
        <section
          className={`content-block image-text side-${block.props.side} ratio-${block.props.ratio}`}
        >
          <ContentImage image={block.props.image} images={images} />
          <Markdown text={block.props.text} />
        </section>
      );
    case "ImagePair":
      return (
        <section className="content-block image-grid cols-2">
          <ContentImage image={block.props.left} images={images} />
          <ContentImage image={block.props.right} images={images} />
        </section>
      );
    case "Gallery":
      return (
        <section
          className={`content-block image-grid cols-${block.props.columns}`}
        >
          {block.props.images.map((img, i) => (
            <ContentImage key={i} image={img} images={images} />
          ))}
        </section>
      );
    case "Team": {
      const selected = block.props.memberIds.length
        ? document.meta.members.filter((m) =>
            block.props.memberIds.some((i) => i.memberId === m.id),
          )
        : document.meta.members;
      return (
        <section
          className={`content-block team-members team-${block.props.layout}`}
        >
          {selected.map((m) => (
            <div className="team-member" key={m.id}>
              {m.photo.assetId ? (
                <ContentImage image={m.photo} images={images} />
              ) : (
                <div className="member-initial">
                  {m.name.slice(0, 1) || "?"}
                </div>
              )}
              <h3>{m.name}</h3>
              <p>{m.role}</p>
            </div>
          ))}
        </section>
      );
    }
    case "LinkButton":
      return (
        <div className="content-block">
          <a
            className="project-link"
            href={block.props.url || undefined}
            target="_blank"
            rel="noopener noreferrer"
          >
            {block.props.label} <span>↗</span>
          </a>
        </div>
      );
    case "Spacer":
      return (
        <div
          className={`block-spacer space-${block.props.size} ${block.props.line === "yes" ? "with-line" : ""}`}
        />
      );
  }
}
export function WorkContent({
  document,
  images,
}: {
  document: WorkDocument;
  images: ImageMap;
}) {
  return (
    <article className="work-content">
      <WorkHeader document={document} images={images} />
      {document.content.content.map((block) => (
        <BlockView
          key={block.props.id}
          block={block}
          document={document}
          images={images}
        />
      ))}
      <div className="content-block project-links">
        {document.meta.links.map((link, i) => (
          <a key={i} href={link.url} target="_blank" rel="noopener noreferrer">
            {link.label} ↗
          </a>
        ))}
      </div>
    </article>
  );
}
