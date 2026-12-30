import { Controller, Get, Param, Query } from '@nestjs/common';
import { notFound } from '../common/errors.js';
import { DaysQuery, EventQuery, PlaceQuery } from './catalog.dto.js';
import { CatalogService } from './catalog.service.js';

const found = <T>(value: T | null): T => { if (!value) throw notFound(); return value; };

@Controller('catalog')
export class CatalogController {
  constructor(private readonly catalog: CatalogService) {}

  @Get('events') list(@Query() query: EventQuery) { return this.catalog.list(query); }
  @Get('categories') categories(@Query() { city }: PlaceQuery) { return this.catalog.categories(city); }
  @Get('cities') cities() { return this.catalog.cities(); }
  @Get('days') days(@Query() query: DaysQuery) { return this.catalog.days(query); }
  @Get('facets') facets(@Query() { city }: PlaceQuery) { return this.catalog.facets(city); }
  @Get('organizers') organizers() { return this.catalog.organizers(); }
  @Get('sitemap') sitemap() { return this.catalog.sitemap(); }
  @Get('resolve/:slug') async resolve(@Param('slug') slug: string) { return found(await this.catalog.resolve(slug)); }
  @Get('organizers/:slug') async organizer(@Param('slug') slug: string) { return found(await this.catalog.organizer(slug)); }
}
