package run.halo.aipagebuilder.sitemap;

import static org.springframework.data.domain.Sort.Order.asc;
import static run.halo.app.extension.ExtensionUtil.notDeleting;
import static run.halo.app.extension.index.query.Queries.isNull;
import static run.halo.app.extension.index.query.Queries.not;

import java.time.Instant;
import java.util.Objects;
import org.springframework.data.domain.Sort;
import reactor.core.publisher.Mono;
import run.halo.aipagebuilder.model.ThemePage;
import run.halo.aipagebuilder.page.PagePaths;
import run.halo.app.extension.ExtensionUtil;
import run.halo.app.extension.ListOptions;
import run.halo.app.extension.PageRequestImpl;
import run.halo.app.extension.ReactiveExtensionClient;
import run.halo.sitemap.SitemapEntry;
import run.halo.sitemap.SitemapPage;
import run.halo.sitemap.SitemapSource;

public class AiPageBuilderSitemapSource implements SitemapSource {

    private static final Sort SORT = Sort.by(asc("metadata.creationTimestamp"), asc("metadata.name"));

    private final ReactiveExtensionClient client;

    public AiPageBuilderSitemapSource(ReactiveExtensionClient client) {
        this.client = client;
    }

    @Override
    public String name() {
        return "ai-page-builder";
    }

    @Override
    public Mono<SitemapPage> list(int page, int size) {
        var options = ListOptions.builder()
                .andQuery(notDeleting())
                .andQuery(not(isNull("spec.publishedRevision")))
                .build();
        return client.listBy(ThemePage.class, options, PageRequestImpl.of(page, size, SORT))
                .map(result -> new SitemapPage(
                        result.getItems().stream()
                                .map(AiPageBuilderSitemapSource::toEntry)
                                .filter(Objects::nonNull)
                                .toList(),
                        result.hasNext()));
    }

    private static SitemapEntry toEntry(ThemePage page) {
        if (ExtensionUtil.isDeleted(page)) {
            return null;
        }
        var spec = page.getSpec();
        if (spec == null || spec.getPublishedRevision() == null || spec.isAuthorizeRequired()) {
            return null;
        }
        var slug = PagePaths.slug(page);
        if (!PagePaths.allowed(slug)) {
            return null;
        }
        return new SitemapEntry("/" + slug, lastModified(page));
    }

    private static Instant lastModified(ThemePage page) {
        var spec = page.getSpec();
        if (spec != null && spec.getUpdatedAt() != null) {
            return spec.getUpdatedAt();
        }
        return page.getMetadata().getCreationTimestamp();
    }
}
