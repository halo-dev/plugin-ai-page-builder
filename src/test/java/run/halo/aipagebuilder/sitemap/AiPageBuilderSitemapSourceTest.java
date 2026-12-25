package run.halo.aipagebuilder.sitemap;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.data.domain.Sort.Order.asc;
import static run.halo.app.extension.ExtensionUtil.notDeleting;
import static run.halo.app.extension.index.query.Queries.isNull;
import static run.halo.app.extension.index.query.Queries.not;

import java.time.Instant;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import reactor.core.publisher.Mono;
import run.halo.aipagebuilder.model.ThemePage;
import run.halo.app.extension.ListOptions;
import run.halo.app.extension.ListResult;
import run.halo.app.extension.Metadata;
import run.halo.app.extension.PageRequest;
import run.halo.app.extension.ReactiveExtensionClient;
import run.halo.sitemap.SitemapEntry;

class AiPageBuilderSitemapSourceTest {

    private static final Instant CREATED_AT = Instant.parse("2026-12-01T00:00:00Z");
    private static final Instant UPDATED_AT = Instant.parse("2026-12-23T10:00:00Z");

    private ReactiveExtensionClient client;
    private AiPageBuilderSitemapSource source;

    @BeforeEach
    void setUp() {
        client = mock(ReactiveExtensionClient.class);
        source = new AiPageBuilderSitemapSource(client);
    }

    @Test
    void shouldListOnlyPublicPublishedPagesWithPagination() {
        var deleted = publishedPage("page-deleted", "about/deleted", false, UPDATED_AT, CREATED_AT);
        deleted.getMetadata().setDeletionTimestamp(Instant.parse("2026-12-24T00:00:00Z"));
        var restricted = publishedPage("page-restricted", "about/restricted", true, UPDATED_AT, CREATED_AT);
        var unpublished = page("page-draft", "about/draft", false, UPDATED_AT, CREATED_AT);
        var invalidSlug = publishedPage("page-invalid", "console/secret", false, UPDATED_AT, CREATED_AT);
        var malformed = publishedPage("page-malformed", "about/malformed", false, UPDATED_AT, CREATED_AT);
        malformed.setSpec(null);
        var legacy = publishedPage("page-legacy", null, false, null, CREATED_AT);
        var publicPage = publishedPage("page-public", "about/company", false, UPDATED_AT, CREATED_AT);

        when(client.listBy(eq(ThemePage.class), any(ListOptions.class), any(PageRequest.class)))
                .thenReturn(Mono.just(new ListResult<>(
                        2,
                        10,
                        25,
                        List.of(deleted, restricted, unpublished, invalidSlug, malformed, legacy, publicPage))));

        var result = source.list(2, 10).block();

        assertThat(source.name()).isEqualTo("ai-page-builder");
        assertThat(result).isNotNull();
        assertThat(result.hasNext()).isTrue();
        assertThat(result.entries())
                .containsExactly(
                        new SitemapEntry("/page-legacy", CREATED_AT), new SitemapEntry("/about/company", UPDATED_AT));

        var optionsCaptor = ArgumentCaptor.forClass(ListOptions.class);
        var pageCaptor = ArgumentCaptor.forClass(PageRequest.class);
        verify(client).listBy(eq(ThemePage.class), optionsCaptor.capture(), pageCaptor.capture());
        var expectedOptions = ListOptions.builder()
                .andQuery(notDeleting())
                .andQuery(not(isNull("spec.publishedRevision")))
                .build();
        assertThat(optionsCaptor.getValue()).isEqualTo(expectedOptions);
        assertThat(pageCaptor.getValue().getPageNumber()).isEqualTo(2);
        assertThat(pageCaptor.getValue().getPageSize()).isEqualTo(10);
        assertThat(pageCaptor.getValue().getSort().getOrderFor("metadata.creationTimestamp"))
                .isEqualTo(asc("metadata.creationTimestamp"));
        assertThat(pageCaptor.getValue().getSort().getOrderFor("metadata.name")).isEqualTo(asc("metadata.name"));
    }

    @Test
    void shouldReturnLastPageWithoutNextPage() {
        var page = publishedPage("page-last", "campaign/launch", false, UPDATED_AT, CREATED_AT);
        when(client.listBy(eq(ThemePage.class), any(ListOptions.class), any(PageRequest.class)))
                .thenReturn(Mono.just(new ListResult<>(3, 10, 21, List.of(page))));

        var result = source.list(3, 10).block();

        assertThat(result).isNotNull();
        assertThat(result.hasNext()).isFalse();
        assertThat(result.entries()).containsExactly(new SitemapEntry("/campaign/launch", UPDATED_AT));
    }

    private static ThemePage publishedPage(
            String name, String slug, boolean authorizeRequired, Instant updatedAt, Instant creationTimestamp) {
        var page = page(name, slug, authorizeRequired, updatedAt, creationTimestamp);
        page.getSpec().setPublishedRevision("revision-" + name);
        return page;
    }

    private static ThemePage page(
            String name, String slug, boolean authorizeRequired, Instant updatedAt, Instant creationTimestamp) {
        var metadata = new Metadata();
        metadata.setName(name);
        metadata.setCreationTimestamp(creationTimestamp);
        var spec = new ThemePage.Spec();
        spec.setSlug(slug);
        spec.setTitle(name);
        spec.setAuthorizeRequired(authorizeRequired);
        spec.setUpdatedAt(updatedAt);
        var page = new ThemePage();
        page.setMetadata(metadata);
        page.setSpec(spec);
        return page;
    }
}
