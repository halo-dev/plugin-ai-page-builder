package run.halo.aipagebuilder.sitemap;

import org.springframework.boot.autoconfigure.condition.ConditionalOnClass;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import run.halo.app.extension.ReactiveExtensionClient;

@Configuration(proxyBeanMethods = false)
@ConditionalOnClass(name = "run.halo.sitemap.SitemapSource")
public class AiPageBuilderSitemapConfiguration {
    @Bean
    AiPageBuilderSitemapSource aiPageBuilderSitemapSource(ReactiveExtensionClient client) {
        return new AiPageBuilderSitemapSource(client);
    }
}
