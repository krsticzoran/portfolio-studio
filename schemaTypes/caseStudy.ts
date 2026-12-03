import {defineArrayMember, defineField, defineType} from 'sanity'

const API_VERSION = '2026-11-01'

// A case study is an article about one project. The structure is free on purpose: the author
// builds it from headings, text, lists and images, so each case study can be shaped differently.
export const caseStudyType = defineType({
  name: 'caseStudy',
  title: 'Case study',
  type: 'document',
  fields: [
    defineField({
      name: 'title',
      title: 'Title',
      type: 'string',
      description: 'The heading of the article (the only H1 on the page).',
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: 'slug',
      title: 'Slug',
      type: 'slug',
      description:
        'The address of the page: /case-studies/<slug>. Click "Generate" to make it from the title.',
      // Sanity checks that the slug is unique, drafts included
      options: {source: 'title', maxLength: 96},
      validation: (rule) => [
        rule.required(),
        // A warning, not an error: changing the slug is allowed, but the old address stops working
        rule
          .custom(async (slug, context) => {
            const current = slug?.current
            if (!current) return true

            const id = context.document?._id.replace(/^drafts\./, '')
            const client = context.getClient({apiVersion: API_VERSION})
            const published = await client.fetch<string | null>(`*[_id == $id][0].slug.current`, {
              id,
            })
            // Not published yet, or unchanged: no old address to break
            if (!published || published === current) return true

            return `Slug changed since publishing (was "${published}"). The old address /case-studies/${published} will return 404: add a redirect from the old to the new address.`
          })
          .warning(),
      ],
    }),
    defineField({
      name: 'project',
      title: 'Project',
      type: 'reference',
      description:
        'The project this case study is about. Its card on the site gets a "Read case study" button.',
      // Stores only the project's _id, so the project lives in one place: a renamed project
      // stays linked, and Sanity won't let the project be deleted while this points to it
      to: [{type: 'project'}],
      // A case study always belongs to an existing project, so no "Create new" button here
      options: {disableNew: true},
      validation: (rule) =>
        rule.required().custom(async (ref, context) => {
          if (!ref?._ref) return true // `required` already reports an empty project

          // At most one case study per project. A published case study and its draft both
          // point to the project, so both ids of this document are excluded.
          const id = context.document?._id.replace(/^drafts\./, '')
          const client = context.getClient({apiVersion: API_VERSION})
          const taken = await client.fetch<number>(
            `count(*[_type == "caseStudy" && project._ref == $ref && !(_id in [$id, $draftId])])`,
            {ref: ref._ref, id, draftId: `drafts.${id}`},
          )
          return taken === 0 || 'This project already has a case study'
        }),
    }),
    defineField({
      name: 'excerpt',
      title: 'Excerpt',
      type: 'text',
      rows: 3,
      description: 'One or two sentences. Shown by Google under the title and in link previews.',
      validation: (rule) => rule.required().max(200),
    }),
    defineField({
      name: 'coverImage',
      title: 'Cover image',
      type: 'image',
      description: 'Shown at the top of the article and when the link is shared.',
      options: {hotspot: true},
      fields: [
        defineField({
          name: 'alt',
          title: 'Alternative text',
          type: 'string',
          description: 'What the image shows, for screen readers and when the image does not load.',
          validation: (rule) => rule.required(),
        }),
      ],
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: 'publishedAt',
      title: 'Published at',
      type: 'datetime',
      initialValue: () => new Date().toISOString(),
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: 'body',
      title: 'Body',
      type: 'array',
      of: [
        defineArrayMember({
          type: 'block',
          // No H1: the title above is the page's H1
          styles: [
            {title: 'Normal', value: 'normal'},
            {title: 'Heading 2', value: 'h2'},
            {title: 'Heading 3', value: 'h3'},
            {title: 'Quote', value: 'blockquote'},
          ],
          lists: [
            {title: 'Bullet', value: 'bullet'},
            {title: 'Numbered', value: 'number'},
          ],
          marks: {
            decorators: [
              {title: 'Strong', value: 'strong'},
              {title: 'Emphasis', value: 'em'},
              {title: 'Code', value: 'code'},
            ],
            annotations: [
              defineArrayMember({
                name: 'link',
                title: 'Link',
                type: 'object',
                fields: [
                  defineField({
                    name: 'href',
                    title: 'URL',
                    type: 'url',
                    // Only these schemes: a `javascript:` link would run code when clicked
                    validation: (rule) =>
                      rule.required().uri({scheme: ['https', 'http', 'mailto']}),
                  }),
                ],
              }),
            ],
          },
        }),
        defineArrayMember({
          type: 'image',
          title: 'Image',
          options: {hotspot: true},
          fields: [
            defineField({
              name: 'alt',
              title: 'Alternative text',
              type: 'string',
              description:
                'What the image shows, for screen readers and when the image does not load.',
              validation: (rule) => rule.required(),
            }),
            defineField({
              name: 'caption',
              title: 'Caption',
              type: 'string',
              description: 'Optional text shown under the image.',
            }),
          ],
        }),
      ],
      validation: (rule) => rule.required().min(1),
    }),
  ],
  orderings: [
    {
      title: 'Newest first',
      name: 'publishedAtDesc',
      by: [{field: 'publishedAt', direction: 'desc'}],
    },
  ],
  preview: {
    // `project.title` follows the reference, so the list shows which project each article is about
    select: {title: 'title', subtitle: 'project.title', media: 'coverImage'},
  },
})
