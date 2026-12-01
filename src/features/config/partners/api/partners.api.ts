import { api } from '../../../../shared/api';

export const partnersApi = api.injectEndpoints({
    endpoints: (builder) => ({
        getPartners: builder.query<any[], { type?: string; q?: string; origen?: string }>({
            query: ({ type, q, origen } = {}) => {
                const params = new URLSearchParams();
                if (type) params.set('type', type);
                if (q) params.set('q', q);
                if (origen) params.set('origen', origen);
                return `partners?${params.toString()}`;
            },
            providesTags: ['Partners'],
        }),
        createPartner: builder.mutation<any, any>({
            query: (body) => ({ url: 'partners', method: 'POST', body }),
            invalidatesTags: ['Partners', 'Importaciones'],
        }),
        updatePartner: builder.mutation<any, { id: string; data: any }>({
            query: ({ id, data }) => ({ url: `partners/${id}`, method: 'PUT', body: data }),
            invalidatesTags: ['Partners', 'Importaciones'],
        }),
        deletePartner: builder.mutation<void, string>({
            query: (id) => ({ url: `partners/${id}`, method: 'DELETE' }),
            invalidatesTags: ['Partners', 'Importaciones'],
        }),
    }),
});

export const { useGetPartnersQuery, useLazyGetPartnersQuery, useCreatePartnerMutation, useUpdatePartnerMutation, useDeletePartnerMutation } = partnersApi;
